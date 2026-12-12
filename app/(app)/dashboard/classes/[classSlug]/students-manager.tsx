"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { generateStudentCode } from "@/lib/codes";
import {
  nameKey,
  splitDuplicateNames,
  studentsFromImportMatrix,
  toLastNameFirst,
} from "@/lib/name-format";
import { normalizeStudentNumber } from "@/lib/student-lookup";
import type { ClassRow, Student } from "@/lib/types";
import { normalizeEmail } from "@/lib/email";
import { matchEmailRows, rowsFromHtml } from "@/lib/email-import";
import { matchStudentNumberRows, type NumberImportRow } from "@/lib/student-number-import";
import NumberImportReview, { type NumberAssignment } from "./number-import-review";
import { numbersFromOtherClasses, type SiblingRow } from "@/lib/sibling-numbers";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import IconButton from "@/app/_components/icon-button";
import CollapsibleSection from "@/app/_components/collapsible-section";
import Button from "@/app/_components/button";
import { Input, Select } from "@/app/_components/input";

const MAX_ATTEMPTS = 5;

// A unique violation on (class_id, student_number) -- unlike a colliding
// random code, retrying won't help.
function isStudentNumberConflict(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "23505" && /student_number/.test(error.message ?? "");
}
const NUMBER_TAKEN = "That student number is already used by another student in this class.";
const numberElsewhere = (n: string, name: string) =>
  `Another class has student number ${n} under a different name than "${name}". If it's the same student, type the name the same way there (Lastname, Firstname); otherwise check the number -- saving it would mix up their records.`;

type SortMode = "original" | "az" | "za";
const NEXT_SORT: Record<SortMode, SortMode> = {
  original: "az",
  az: "za",
  za: "original",
};
const SORT_LABEL: Record<SortMode, string> = {
  original: "Sort: Order added",
  az: "Sort: A → Z",
  za: "Sort: Z → A",
};

function UploadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="mr-0.5">
      <path d="M8 10.5V2.5M8 2.5 5 5.5M8 2.5l3 3M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function StudentsManager({
  classId,
  classSlug,
  initialStudents,
}: {
  classId: string;
  // Only used to build links into /record-card/[classSlug] and
  // /qr/[classSlug] -- classId (the real uuid) is what every data
  // query/mutation uses.
  classSlug: string;
  initialStudents: Student[];
}) {
  const router = useRouter();
  const [students, setStudents] = useState(initialStudents);
  const [name, setName] = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("az");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editNumber, setEditNumber] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [transferIds, setTransferIds] = useState<string[] | null>(null);
  const [transferClasses, setTransferClasses] = useState<
    Pick<ClassRow, "id" | "name">[]
  >([]);
  const [transferClassesLoading, setTransferClassesLoading] = useState(false);
  const [transferTarget, setTransferTarget] = useState("");
  const [transferSaving, setTransferSaving] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const confirm = useConfirm();

  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const displayedStudents = useMemo(() => {
    const list = [...students];
    if (sortMode === "az") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === "za") {
      list.sort((a, b) => b.name.localeCompare(a.name));
    } else {
      list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    }
    return list;
  }, [students, sortMode]);

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Row numbers stay the student's position in the sorted list, so a
  // filtered row still reads "17." rather than renumbering from 1.
  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = displayedStudents.map((student, i) => ({ student, n: i + 1 }));
    if (!q) return rows;
    return rows.filter(
      ({ student }) =>
        student.name.toLowerCase().includes(q) ||
        student.code.toLowerCase().includes(q) ||
        (student.student_number ?? "").toLowerCase().includes(normalizeStudentNumber(q).toLowerCase() || q),
    );
  }, [displayedStudents, query]);
  const allVisibleSelected =
    visibleRows.length > 0 && visibleRows.every(({ student }) => selected.has(student.id));

  // "/" jumps to the search box from anywhere on the page (unless already typing).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      searchRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleSelectAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const { student } of visibleRows) {
        if (allVisibleSelected) next.delete(student.id);
        else next.add(student.id);
      }
      return next;
    });
  }

  function resetSelected() {
    setSelected(new Set());
  }

  // Student numbers another class (any teacher's) already uses for a
  // different person -- checked on the server, which can see every class.
  // Throws when the check itself fails, so a number is never saved unchecked.
  // When the other class has the number under what is probably the same
  // student with a different given name ("Salvador, Andrei B." vs "Salvador,
  // John Andrei B."), the teacher is asked; a yes moves that number out of
  // `used` and into `renames` (number -> the other class's spelling), which
  // the caller saves as the student's name so both records agree.
  async function numbersUsedElsewhere(
    entries: { studentNumber: string; name: string }[],
  ): Promise<{ used: Set<string>; renames: Map<string, string> }> {
    const renames = new Map<string, string>();
    if (!entries.length) return { used: new Set(), renames };
    const res = await fetch("/api/student-numbers/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, entries }),
    });
    const body = (await res.json().catch(() => null)) as {
      conflicts?: string[];
      suggestions?: { studentNumber: string; name: string; suggestedName: string }[];
      error?: string;
    } | null;
    if (!res.ok || !Array.isArray(body?.conflicts)) {
      throw new Error(body?.error ?? "Couldn't check the student numbers. Try again.");
    }
    const used = new Set(body.conflicts);
    for (const sug of body.suggestions ?? []) {
      if (!used.has(sug.studentNumber)) continue;
      const same = await confirm(
        `Another class has student number ${sug.studentNumber} as "${sug.suggestedName}". ` +
          `Is that the same student as "${sug.name}"?\n\nIf yes, this student is saved as "${sug.suggestedName}" ` +
          `so both classes share one QR code and record.`,
        { title: "Same student?", confirmLabel: "Yes, same student", cancelLabel: "No" },
      );
      if (same) {
        used.delete(sug.studentNumber);
        renames.set(sug.studentNumber, sug.suggestedName);
      }
    }
    return { used, renames };
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);

    let formattedName = toLastNameFirst(name);
    const number = normalizeStudentNumber(studentNumber) || null;
    if (number && students.some((s) => s.student_number === number)) {
      setError(NUMBER_TAKEN);
      setLoading(false);
      return;
    }
    if (number) {
      try {
        const { used, renames } = await numbersUsedElsewhere([{ studentNumber: number, name: formattedName }]);
        if (used.has(number)) {
          setError(numberElsewhere(number, formattedName));
          setLoading(false);
          return;
        }
        formattedName = renames.get(number) ?? formattedName;
      } catch (err) {
        setError((err as Error).message);
        setLoading(false);
        return;
      }
    }
    const { duplicates } = splitDuplicateNames(
      [formattedName],
      students.map((s) => s.name),
    );
    if (duplicates.length > 0) {
      const proceed = await confirm(
        `"${formattedName}" is already in this class. Add another entry anyway?`,
      );
      if (!proceed) {
        setLoading(false);
        return;
      }
    }
    const supabase = createClient();
    let lastError: string | null = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const code = generateStudentCode();
      const { data, error: insertError } = await supabase
        .from("students")
        .insert({ class_id: classId, name: formattedName, code, student_number: number })
        .select()
        .single();

      if (!insertError && data) {
        setStudents((prev) => [...prev, data as Student]);
        showToast(`"${formattedName}" added`);
        setName("");
        setStudentNumber("");
        setLoading(false);
        router.refresh();
        return;
      }

      if (isStudentNumberConflict(insertError)) {
        lastError = NUMBER_TAKEN;
        break;
      }
      // 23505 = unique_violation - the code collided, try again with a new one.
      if (insertError?.code === "23505") {
        lastError = insertError.message;
        continue;
      }

      lastError = insertError?.message ?? "Could not add student.";
      break;
    }

    setError(lastError);
    setLoading(false);
  }

  async function handleImport(file: File) {
    setImporting(true);
    setError(null);

    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    // Read as a raw matrix rather than sheet_to_json's row-1-is-the-header
    // default -- school class-list exports often have a title/letterhead
    // block above the real column headers, and namesFromImportMatrix scans
    // for the actual header row instead of assuming it's row 1.
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
    });

    if (matrix.length === 0) {
      setError("That file has no rows.");
      setImporting(false);
      return;
    }

    const imported = studentsFromImportMatrix(matrix).map((s) => ({
      ...s,
      studentNumber: normalizeStudentNumber(s.studentNumber) || null,
    }));

    if (imported.length === 0) {
      setError("No student names found in that file.");
      setImporting(false);
      return;
    }

    const supabase = createClient();

    // Students already in the class (same student number, else same name)
    // aren't added again -- but a re-imported class list fills in the
    // student numbers they don't have yet, which is how an existing class
    // gets onto one-QR-for-every-subject.
    const byNumber = new Map(students.filter((s) => s.student_number).map((s) => [s.student_number!, s]));
    // Only students without a number can be matched by name -- two people
    // can share a name, but not a student number.
    const unnumberedByName = new Map(students.filter((s) => !s.student_number).map((s) => [nameKey(s.name), s]));
    const allNames = new Set(students.map((s) => nameKey(s.name)));
    const numberUpdates = new Map<string, string>();
    const seen = new Set<string>();
    const rowsToAdd: typeof imported = [];
    for (const row of imported) {
      // Repeated within the file itself.
      const key = row.studentNumber ? `#${row.studentNumber}` : nameKey(row.name);
      if (seen.has(key)) continue;
      seen.add(key);

      if (row.studentNumber) {
        if (byNumber.has(row.studentNumber)) continue;
        const existing = unnumberedByName.get(nameKey(row.name));
        if (existing) {
          numberUpdates.set(existing.id, row.studentNumber);
          unnumberedByName.delete(nameKey(row.name));
          continue;
        }
      } else if (allNames.has(nameKey(row.name))) {
        continue;
      }
      rowsToAdd.push(row);
    }
    const duplicates = imported.length - rowsToAdd.length - numberUpdates.size;

    // A number another class uses for a different person is left out (the
    // student is still added, without it) and listed for the teacher.
    let leftOut: string[] = [];
    // Existing students confirmed as the same person as another class's
    // spelling: saved under that name along with the number.
    const renamesById = new Map<string, string>();
    try {
      const nameById = new Map(students.map((s) => [s.id, s.name]));
      const { used, renames } = await numbersUsedElsewhere([
        ...[...numberUpdates].map(([id, studentNumber]) => ({ studentNumber, name: nameById.get(id) ?? "" })),
        ...rowsToAdd.filter((r) => r.studentNumber).map((r) => ({ studentNumber: r.studentNumber!, name: r.name })),
      ]);
      for (const [id, number] of numberUpdates) {
        if (used.has(number)) {
          numberUpdates.delete(id);
          leftOut.push(number);
        } else if (renames.has(number)) {
          renamesById.set(id, renames.get(number)!);
        }
      }
      for (const row of rowsToAdd) {
        if (row.studentNumber && used.has(row.studentNumber)) {
          leftOut.push(row.studentNumber);
          row.studentNumber = null;
        } else if (row.studentNumber && renames.has(row.studentNumber)) {
          row.name = renames.get(row.studentNumber)!;
        }
      }
      leftOut = [...new Set(leftOut)];
    } catch (err) {
      setError((err as Error).message);
      setImporting(false);
      return;
    }
    const leftOutNote = leftOut.length
      ? `Left out student number${leftOut.length === 1 ? "" : "s"} ${leftOut.join(", ")}: another class has ${leftOut.length === 1 ? "it" : "them"} under a different student's name. Check ${leftOut.length === 1 ? "it" : "them"} before adding by Edit.`
      : null;

    let numbersSaved = 0;
    for (const [id, number] of numberUpdates) {
      const newName = renamesById.get(id);
      const { error: updateError } = await supabase
        .from("students")
        .update(newName ? { student_number: number, name: newName } : { student_number: number })
        .eq("id", id);
      if (!updateError) {
        numbersSaved++;
        setStudents((prev) =>
          prev.map((s) => (s.id === id ? { ...s, student_number: number, ...(newName ? { name: newName } : {}) } : s)),
        );
      }
    }

    if (rowsToAdd.length === 0) {
      if (numbersSaved > 0) {
        showToast(`Added student numbers for ${numbersSaved} student${numbersSaved === 1 ? "" : "s"}`);
        router.refresh();
        if (leftOutNote) setError(leftOutNote);
      } else {
        setError(leftOutNote ?? `All ${imported.length} students in that file are already in this class.`);
      }
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    let lastError: string | null = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const payload = rowsToAdd.map((row) => ({
        class_id: classId,
        name: row.name,
        code: generateStudentCode(),
        student_number: row.studentNumber,
      }));

      const { data, error: insertError } = await supabase
        .from("students")
        .insert(payload)
        .select();

      if (!insertError && data) {
        setStudents((prev) => [...prev, ...(data as Student[])]);
        showToast(
          `${data.length} student${data.length === 1 ? "" : "s"} imported` +
            (numbersSaved > 0 ? `, ${numbersSaved} student number${numbersSaved === 1 ? "" : "s"} added` : "") +
            (duplicates > 0 ? `, ${duplicates} duplicate${duplicates === 1 ? "" : "s"} skipped` : ""),
        );
        if (leftOutNote) setError(leftOutNote);
        setImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
        router.refresh();
        return;
      }

      if (isStudentNumberConflict(insertError)) {
        lastError = NUMBER_TAKEN;
        break;
      }
      // 23505 = unique_violation - a generated code collided, retry the batch.
      if (insertError?.code === "23505") {
        lastError = insertError.message;
        continue;
      }

      lastError = insertError?.message ?? "Import failed.";
      break;
    }

    setError(lastError);
    setImporting(false);
  }

  async function handleRemove(studentId: string, studentName: string) {
    const confirmed = await confirm(`Delete "${studentName}"? This can't be undone.`, {
      danger: true,
      confirmLabel: "Delete",
    });
    if (!confirmed) return;

    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("students")
      .delete()
      .eq("id", studentId);

    if (!deleteError) {
      setStudents((prev) => prev.filter((s) => s.id !== studentId));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(studentId);
        return next;
      });
      if (editingId === studentId) cancelEdit();
      router.refresh();
    }
  }

  async function resetDevice(studentId: string, studentName: string) {
    const confirmed = await confirm(
      `Reset the check-in device for "${studentName}"? They'll be able to self check-in from a different phone next time.`,
      { confirmLabel: "Reset" },
    );
    if (!confirmed) return;

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("students")
      .update({ device_id: null })
      .eq("id", studentId);

    if (!updateError) {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, device_id: null } : s)),
      );
      showToast(`Reset check-in device for "${studentName}"`);
    }
  }

  async function handleRemoveSelected() {
    if (selected.size === 0) return;
    const confirmed = await confirm(
      `Delete ${selected.size} student${selected.size === 1 ? "" : "s"}? This can't be undone.`,
      { danger: true, confirmLabel: "Delete" },
    );
    if (!confirmed) return;

    const ids = Array.from(selected);
    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from("students")
      .delete()
      .in("id", ids);

    if (!deleteError) {
      setStudents((prev) => prev.filter((s) => !selected.has(s.id)));
      showToast(`${ids.length} student${ids.length === 1 ? "" : "s"} removed`);
      setSelected(new Set());
      if (editingId && selected.has(editingId)) cancelEdit();
      router.refresh();
    }
  }

  function startEdit(student: Student) {
    setEditingId(student.id);
    setEditName(student.name);
    setEditEmail(student.email ?? "");
    setEditNumber(student.student_number ?? "");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditEmail("");
    setEditNumber("");
  }

  function editKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") saveEdit();
    if (e.key === "Escape") cancelEdit();
  }

  // Rendered in the Email column, or under the name on narrow screens.
  const emailField = (
    <Input
      type="email"
      inputMode="email"
      value={editEmail}
      onChange={(e) => setEditEmail(e.target.value)}
      onKeyDown={editKeyDown}
      placeholder="name@example.com"
      aria-label="Email (optional, for grade notices)"
      title="Optional. Gets an email when grades are released."
      autoComplete="off"
      data-1p-ignore
      data-lpignore="true"
      className="w-full !py-1"
    />
  );

  const numberField = (
    <Input
      type="text"
      value={editNumber}
      onChange={(e) => setEditNumber(e.target.value)}
      onKeyDown={editKeyDown}
      placeholder="Student no."
      aria-label="Student number (optional)"
      title="The school student number. Students with one use a single QR code for every subject."
      autoComplete="off"
      className="w-full font-mono !py-1"
    />
  );

  // Bulk "add emails" from an Excel/CSV sheet or a Word document. Rows are
  // matched to students by code or name (lib/email-import.ts); nothing is
  // saved until the teacher confirms the summary.
  const emailFileRef = useRef<HTMLInputElement>(null);
  const [importingEmails, setImportingEmails] = useState(false);

  // Every row of an Excel/CSV file (all sheets) or a Word document; null
  // (with an error shown) for any other file type.
  async function readRows(file: File): Promise<unknown[][] | null> {
    const buffer = await file.arrayBuffer();
    if (/\.docx$/i.test(file.name)) {
      const mammoth = await import("mammoth");
      const { value: html } = await mammoth.convertToHtml({ arrayBuffer: buffer });
      return rowsFromHtml(html, (h) => new DOMParser().parseFromString(h, "text/html"));
    }
    if (/\.(xlsx|xls|csv)$/i.test(file.name)) {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(buffer, { type: "array" });
      return workbook.SheetNames.flatMap((name) =>
        XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, defval: "" }),
      );
    }
    setError("Use an Excel (.xlsx, .xls, .csv) or Word (.docx) file. For an old .doc file, save it as .docx first.");
    return null;
  }

  // Bulk "add student numbers": rows are scored against every student
  // (lib/student-number-import.ts), then the teacher reviews every pairing
  // in NumberImportReview -- and can change any of them -- before saving.
  const numberFileRef = useRef<HTMLInputElement>(null);
  const [importingNumbers, setImportingNumbers] = useState(false);
  const [numberReview, setNumberReview] = useState<NumberImportRow[] | null>(null);
  const [savingNumbers, setSavingNumbers] = useState(false);
  // "number|studentId" pairs the server refused: another class has that
  // number under a different student's name.
  const [numberClashes, setNumberClashes] = useState<Set<string>>(new Set());

  async function handleNumberImport(file: File) {
    setImportingNumbers(true);
    setError(null);
    try {
      const rows = await readRows(file);
      if (!rows) return;
      const matched = matchStudentNumberRows(rows, students);
      if (matched.length === 0) {
        setError("No student numbers found in that file.");
        return;
      }
      setNumberClashes(new Set());
      setNumberReview(matched);
    } catch {
      setError("Couldn't read that file. Make sure it's a valid Excel or Word file.");
    } finally {
      setImportingNumbers(false);
      if (numberFileRef.current) numberFileRef.current.value = "";
    }
  }

  async function saveNumbers(toSave: NumberAssignment[]) {
    setSavingNumbers(true);
    // Checked against every other class first; a clash keeps the review open
    // with those rows marked, so the teacher fixes them or saves the rest.
    let renames = new Map<string, string>();
    try {
      const nameById = new Map(students.map((s) => [s.id, s.name]));
      const checked = await numbersUsedElsewhere(
        toSave.map((m) => ({ studentNumber: m.studentNumber, name: nameById.get(m.studentId) ?? "" })),
      );
      const used = checked.used;
      renames = checked.renames;
      const clashes = toSave.filter((m) => used.has(m.studentNumber));
      if (clashes.length && !numberReview) {
        // From the "numbers from your other classes" banner: no review to mark.
        setError(
          `Another class uses ${clashes.length === 1 ? "this number" : "these numbers"} under a different name: ` +
            clashes.map((m) => `${nameById.get(m.studentId)} (${m.studentNumber})`).join("; "),
        );
        setSavingNumbers(false);
        return;
      }
      if (clashes.length) {
        setNumberClashes((prev) => new Set([...prev, ...clashes.map((m) => `${m.studentNumber}|${m.studentId}`)]));
        setSavingNumbers(false);
        return;
      }
    } catch (err) {
      setError((err as Error).message);
      setSavingNumbers(false);
      return;
    }
    const supabase = createClient();
    // Clear numbers being moved between students first, so swapping two
    // students' numbers doesn't trip the one-number-per-class rule.
    const moving = toSave.filter((m) =>
      students.some((s) => s.id !== m.studentId && s.student_number === m.studentNumber),
    );
    if (moving.length) {
      await supabase
        .from("students")
        .update({ student_number: null })
        .eq("class_id", classId)
        .in("student_number", moving.map((m) => m.studentNumber));
    }
    const failed: string[] = [];
    for (let i = 0; i < toSave.length; i += 10) {
      await Promise.all(
        toSave.slice(i, i + 10).map(async (m) => {
          const newName = renames.get(m.studentNumber);
          const { error: updateError } = await supabase
            .from("students")
            .update(newName ? { student_number: m.studentNumber, name: newName } : { student_number: m.studentNumber })
            .eq("id", m.studentId);
          if (updateError) failed.push(students.find((s) => s.id === m.studentId)?.name ?? m.studentNumber);
        }),
      );
    }
    const failedSet = new Set(failed);
    const saved = new Map(
      toSave
        .filter((m) => !failedSet.has(students.find((s) => s.id === m.studentId)?.name ?? m.studentNumber))
        .map((m) => [m.studentId, m.studentNumber]),
    );
    const movedNumbers = new Set(moving.map((m) => m.studentNumber));
    setStudents((prev) =>
      prev.map((s) =>
        saved.has(s.id)
          ? { ...s, student_number: saved.get(s.id), name: renames.get(saved.get(s.id)!) ?? s.name }
          : s.student_number && movedNumbers.has(s.student_number)
            ? { ...s, student_number: null }
            : s,
      ),
    );
    setSavingNumbers(false);
    setNumberReview(null);
    if (failed.length) setError(`Couldn't save student numbers for: ${failed.join("; ")}`);
    showToast(`Saved ${saved.size} student number${saved.size === 1 ? "" : "s"}.`);
    router.refresh();
  }

  // Numbers this teacher already entered for the same students in another
  // class (e.g. CSS 113 has them, CWTS doesn't): offered as a one-click fill,
  // so those students get one "all subjects" QR code instead of a second one.
  const [siblingRows, setSiblingRows] = useState<SiblingRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: classes } = await supabase.from("classes").select("id, name").neq("id", classId);
      if (!classes?.length) return;
      const classNames = new Map(classes.map((c) => [c.id as string, c.name as string]));
      const { data: rows } = await supabase
        .from("students")
        .select("name, student_number, class_id")
        .in("class_id", [...classNames.keys()])
        .not("student_number", "is", null);
      if (cancelled || !rows) return;
      setSiblingRows(
        rows.map((r) => ({
          name: r.name as string,
          student_number: r.student_number as string,
          className: classNames.get(r.class_id as string) ?? "another class",
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);
  const siblingMatches = useMemo(() => numbersFromOtherClasses(students, siblingRows), [students, siblingRows]);
  const siblingClassNames = [...new Set(siblingMatches.map((m) => m.className))];

  async function handleEmailImport(file: File) {
    setImportingEmails(true);
    setError(null);
    try {
      const rows = await readRows(file);
      if (!rows) return;

      const { matches, unmatched, invalid } = matchEmailRows(rows, students);
      const changes = matches.filter((m) => students.find((s) => s.id === m.studentId)?.email !== m.email);
      if (matches.length === 0) {
        setError(
          unmatched.length
            ? `Found ${unmatched.length} email${unmatched.length === 1 ? "" : "s"}, but none matched a student in this class by name or code.`
            : "No email addresses found in that file.",
        );
        return;
      }
      if (changes.length === 0) {
        showToast(`All ${matches.length} matched students already have those emails.`);
        return;
      }

      const replacing = changes.filter((m) => students.find((s) => s.id === m.studentId)?.email).length;
      const skipped = [...unmatched, ...invalid];
      const ok = await confirm(
        [
          `Save emails for ${changes.length} student${changes.length === 1 ? "" : "s"}` +
            (replacing ? ` (${replacing} replacing an existing email)` : "") +
            ".",
          skipped.length
            ? `${skipped.length} row${skipped.length === 1 ? "" : "s"} skipped (no matching student, a student listed twice, or a bad address): ` +
              skipped
                .slice(0, 5)
                .map((r) => `"${r.length > 60 ? `${r.slice(0, 57)}...` : r}"`)
                .join(", ") +
              (skipped.length > 5 ? `, and ${skipped.length - 5} more.` : ".")
            : "",
        ]
          .filter(Boolean)
          .join(" "),
        { title: "Import student emails?", confirmLabel: "Save emails" },
      );
      if (!ok) return;

      const supabase = createClient();
      const failed: string[] = [];
      for (let i = 0; i < changes.length; i += 10) {
        await Promise.all(
          changes.slice(i, i + 10).map(async (m) => {
            const { error: updateError } = await supabase
              .from("students")
              .update({ email: m.email })
              .eq("id", m.studentId);
            if (updateError) failed.push(m.studentName);
          }),
        );
      }
      const savedIds = new Map(changes.filter((m) => !failed.includes(m.studentName)).map((m) => [m.studentId, m.email]));
      setStudents((prev) => prev.map((s) => (savedIds.has(s.id) ? { ...s, email: savedIds.get(s.id) } : s)));
      if (failed.length) setError(`Couldn't save emails for: ${failed.join("; ")}`);
      showToast(`Saved ${savedIds.size} email${savedIds.size === 1 ? "" : "s"}.`);
      router.refresh();
    } catch {
      setError("Couldn't read that file. Make sure it's a valid Excel or Word file.");
    } finally {
      setImportingEmails(false);
      if (emailFileRef.current) emailFileRef.current.value = "";
    }
  }

  async function saveEdit() {
    if (!editingId || !editName.trim()) return;
    // Optional; used for "your grade is posted" emails (lib/notify.ts).
    const email = normalizeEmail(editEmail);
    if (email === undefined) {
      showToast("That email address doesn't look right.");
      return;
    }
    const number = normalizeStudentNumber(editNumber) || null;
    if (number && students.some((s) => s.id !== editingId && s.student_number === number)) {
      showToast(NUMBER_TAKEN);
      return;
    }
    setEditSaving(true);
    let newName = toLastNameFirst(editName);
    if (number) {
      try {
        const { used, renames } = await numbersUsedElsewhere([{ studentNumber: number, name: newName }]);
        if (used.has(number)) {
          setEditSaving(false);
          showToast(numberElsewhere(number, newName));
          return;
        }
        newName = renames.get(number) ?? newName;
      } catch (err) {
        setEditSaving(false);
        showToast((err as Error).message);
        return;
      }
    }

    const supabase = createClient();
    const { data, error: updateError } = await supabase
      .from("students")
      .update({ name: newName, email, student_number: number })
      .eq("id", editingId)
      .select()
      .single();

    setEditSaving(false);

    if (updateError) {
      showToast(isStudentNumberConflict(updateError) ? NUMBER_TAKEN : updateError.message);
      return;
    }

    setStudents((prev) =>
      prev.map((s) => (s.id === editingId ? (data as Student) : s)),
    );
    showToast("Student updated");
    cancelEdit();
    router.refresh();
  }

  async function openTransfer(ids: string[]) {
    if (ids.length === 0) return;
    setTransferIds(ids);
    setTransferTarget("");
    setTransferError(null);
    setTransferClassesLoading(true);

    const supabase = createClient();
    const { data, error: classesError } = await supabase
      .from("classes")
      .select("id, name")
      .eq("archived", false)
      .neq("id", classId)
      .order("name", { ascending: true });

    if (classesError) {
      setTransferError(classesError.message);
    } else {
      setTransferClasses((data as Pick<ClassRow, "id" | "name">[] | null) ?? []);
    }
    setTransferClassesLoading(false);
  }

  function closeTransfer() {
    setTransferIds(null);
    setTransferTarget("");
    setTransferError(null);
  }

  async function confirmTransfer() {
    if (!transferIds || !transferTarget) return;
    setTransferSaving(true);
    setTransferError(null);

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("students")
      .update({ class_id: transferTarget })
      .in("id", transferIds);

    setTransferSaving(false);

    if (updateError) {
      setTransferError(updateError.message);
      return;
    }

    const targetName =
      transferClasses.find((c) => c.id === transferTarget)?.name ?? "the class";
    const count = transferIds.length;
    setStudents((prev) => prev.filter((s) => !transferIds.includes(s.id)));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of transferIds) next.delete(id);
      return next;
    });
    if (editingId && transferIds.includes(editingId)) cancelEdit();
    showToast(`${count} student${count === 1 ? "" : "s"} transferred to "${targetName}"`);
    closeTransfer();
    router.refresh();
  }

  return (
    <div className="mt-6">
      <form onSubmit={handleAdd} className="flex flex-wrap gap-3">
        <Input
          type="text"
          placeholder="Lastname, Firstname M.I."
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Input
          type="text"
          placeholder="Student no. (optional)"
          value={studentNumber}
          onChange={(e) => setStudentNumber(e.target.value)}
          aria-label="Student number (optional)"
          title="The school student number. Students with one use a single QR code for every subject."
          autoComplete="off"
          className="w-full font-mono sm:w-48"
        />
        <Button type="submit" disabled={loading} className="whitespace-nowrap">
          {loading ? "Adding..." : "Add student"}
        </Button>
      </form>

      {/* Native file pickers stay hidden; solid buttons open them, matching
          "Add student". Gold stays reserved for the print/export links. */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImport(file);
        }}
      />
      <input
        ref={emailFileRef}
        type="file"
        accept=".xlsx,.xls,.csv,.docx"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleEmailImport(file);
        }}
      />
      <input
        ref={numberFileRef}
        type="file"
        accept=".xlsx,.xls,.csv,.docx"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleNumberImport(file);
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ImportMenu
          busyLabel={
            importing
              ? "Importing..."
              : importingEmails
                ? "Reading emails..."
                : importingNumbers
                  ? "Reading numbers..."
                  : null
          }
          items={[
            {
              label: "Students",
              hint: "Class list from Excel; a Student No. column is picked up too",
              onSelect: () => fileInputRef.current?.click(),
            },
            {
              label: "Emails",
              hint: "Excel or Word, with each student's name or code",
              onSelect: () => emailFileRef.current?.click(),
              disabled: students.length === 0,
            },
            {
              label: "Student numbers",
              hint: "Excel or Word, with each student's name or code",
              onSelect: () => numberFileRef.current?.click(),
              disabled: students.length === 0,
            },
          ]}
        />
        <div className="flex w-full gap-3 sm:ml-auto sm:w-auto">
          <Button href={`/record-card/${classSlug}`} variant="highlight" className="flex-1 text-center sm:flex-none">
            Record Cards (all students)
          </Button>
          <Button href={`/qr/${classSlug}`} variant="highlight" className="flex-1 text-center sm:flex-none">
            Print QR codes
          </Button>
        </div>
      </div>

      <p className="mt-2 text-xs text-muted">
        Import a class list (Excel), or emails or student numbers (Excel or Word) matched to students by name or
        code. A student with a student number uses one QR code for every subject, with every teacher.
      </p>

      {siblingMatches.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-brass/40 bg-brass/10 px-4 py-3 text-sm">
          <p className="flex-1">
            {siblingMatches.length} student{siblingMatches.length === 1 ? " has" : "s have"} a student number in{" "}
            {siblingClassNames.join(", ")} but not here, so their QR code here is a separate one. Add the numbers so
            they use the same QR code for every subject.
          </p>
          <Button
            variant="highlight"
            disabled={savingNumbers}
            onClick={() => saveNumbers(siblingMatches.map(({ studentId, studentNumber }) => ({ studentId, studentNumber })))}
          >
            {savingNumbers ? "Adding..." : "Add student numbers"}
          </Button>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      <div className="mt-6">
        <CollapsibleSection
          title="Students"
          subtitle={
            query.trim()
              ? `${visibleRows.length} of ${displayedStudents.length} students`
              : `${displayedStudents.length} students`
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Input
                ref={searchRef}
                type="search"
                placeholder="Search name, student no. or code"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setQuery("");
                    e.currentTarget.blur();
                  }
                }}
                aria-label="Search students by name, student number or code"
                className="w-full !py-1.5 pr-8 text-sm"
              />
              {!query && (
                <kbd className="pointer-events-none absolute right-2 hidden sm:block top-1/2 -translate-y-1/2 rounded border border-line px-1.5 font-mono text-[10px] text-muted">
                  /
                </kbd>
              )}
            </div>
            <button
              onClick={() => setSortMode((prev) => NEXT_SORT[prev])}
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition hover:bg-slate-light"
            >
              {SORT_LABEL[sortMode]}
            </button>

            {selected.size > 0 && (
              <div className="ml-auto flex flex-wrap items-center gap-3 rounded-lg border border-gold bg-gold/10 px-3 py-1.5">
                <span className="text-sm font-medium text-ink">
                  {selected.size} selected
                </span>
                <Button href={`/qr/${classSlug}?ids=${Array.from(selected).join(",")}`} variant="highlight" size="sm">
                  Print QR for selected
                </Button>
                <Button variant="secondary" size="sm" onClick={() => openTransfer(Array.from(selected))}>
                  Transfer selected
                </Button>
                <Button variant="danger" size="sm" onClick={handleRemoveSelected}>
                  Remove selected
                </Button>
                <Button variant="secondary" size="sm" onClick={resetSelected}>
                  Reset selected
                </Button>
              </div>
            )}
          </div>

          <div className="mt-3 max-h-[min(70vh,48rem)] overflow-auto rounded-md border border-line">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-[1]">
              <tr className="border-b border-line bg-slate-light text-xs font-semibold text-navy">
                <th className="w-10 py-2 pl-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all students"
                  />
                </th>
                <th className="hidden w-10 py-2 sm:table-cell">#</th>
                <th className="py-2">Name</th>
                <th className="hidden w-[26%] py-2 md:table-cell">Email</th>
                <th className="hidden w-40 py-2 sm:table-cell">Student no.</th>
                <th className="hidden w-28 py-2 sm:table-cell">Code</th>
                <th className="py-2 pr-3" />
              </tr>
            </thead>
            <tbody>
              {visibleRows.map(({ student: s, n }) => {
                const isEditing = editingId === s.id;
                return (
                  <tr key={s.id} className="border-b border-line last:border-b-0 hover:bg-slate-light/40">
                    <td className="py-1.5 pl-3">
                      <input
                        type="checkbox"
                        checked={selected.has(s.id)}
                        onChange={() => toggleSelected(s.id)}
                        aria-label={`Select ${s.name}`}
                      />
                    </td>
                    <td className="hidden py-1.5 font-mono text-xs text-muted sm:table-cell">{n}.</td>
                    <td className="py-1.5 pr-2 text-ink">
                      {isEditing && (
                        <Input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={editKeyDown}
                          aria-label="Name"
                          autoComplete="off"
                          autoFocus
                          className="w-full !border-gold !py-1"
                        />
                      )}
                      {/* Below md the Email column is hidden, so its field sits under the name. */}
                      {isEditing && <div className="mt-1.5 md:hidden">{emailField}</div>}
                      {!isEditing && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="font-semibold">
                            {s.name}
                          </span>
                          {s.device_id && (
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                              className="shrink-0 text-ink/40"
                            >
                              <title>Checked in from a locked device</title>
                              <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
                              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                            </svg>
                          )}
                        </span>
                      )}
                      {!isEditing && s.email && (
                        <span className="block truncate text-xs text-muted md:hidden">{s.email}</span>
                      )}
                      {isEditing && <div className="mt-1.5 sm:hidden">{numberField}</div>}
                      {!isEditing && (
                        <span className="mt-0.5 block font-mono text-xs text-slate sm:hidden">
                          <span className="text-muted">{n}.</span> {s.student_number ? `${s.student_number} · ` : ""}
                          {s.code}
                        </span>
                      )}
                    </td>
                    <td className="hidden max-w-0 py-1.5 pr-2 md:table-cell">
                      {isEditing ? (
                        emailField
                      ) : s.email ? (
                        <span className="block truncate text-sm text-slate" title={s.email}>
                          {s.email}
                        </span>
                      ) : (
                        <span className="text-sm text-ink/25">—</span>
                      )}
                    </td>
                    <td className="hidden py-1.5 pr-2 font-mono text-slate sm:table-cell">
                      {isEditing ? (
                        numberField
                      ) : s.student_number ? (
                        <span title="Student number: one QR code for every subject">{s.student_number}</span>
                      ) : (
                        <span className="text-ink/25">—</span>
                      )}
                    </td>
                    <td className="hidden py-1.5 pr-2 font-mono text-slate sm:table-cell">{s.code}</td>
                    <td className="py-1.5 pr-3 text-right">
                      {isEditing ? (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={saveEdit} disabled={editSaving}>
                            {editSaving ? "Saving..." : "Save"}
                          </Button>
                          <Button variant="secondary" size="sm" onClick={cancelEdit}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="ml-auto grid w-fit grid-cols-3 gap-1.5 sm:flex sm:justify-end sm:gap-2">
                          <IconButton
                            icon="record"
                            color="gold"
                            label="Record Card"
                            href={`/record-card/${classSlug}/${s.id}`}
                          />
                          <IconButton
                            icon="edit"
                            color="success"
                            label="Edit"
                            onClick={() => startEdit(s)}
                          />
                          <IconButton
                            icon="transfer"
                            color="ink"
                            label="Transfer to another class"
                            onClick={() => openTransfer([s.id])}
                          />
                          {s.device_id && (
                            <IconButton
                              icon="reset"
                              color="success"
                              label="Reset check-in device"
                              onClick={() => resetDevice(s.id, s.name)}
                            />
                          )}
                          <IconButton
                            icon="delete"
                            color="danger"
                            label="Remove"
                            onClick={() => handleRemove(s.id, s.name)}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-muted">
                    {displayedStudents.length === 0 ? "No students yet." : `No students match "${query.trim()}".`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </CollapsibleSection>
      </div>

      {numberReview && (
        <NumberImportReview
          rows={numberReview}
          students={students}
          saving={savingNumbers}
          clashes={numberClashes}
          onCancel={() => setNumberReview(null)}
          onSave={saveNumbers}
        />
      )}

      {transferIds && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[14px] border border-line/70 bg-card shadow-card p-5 shadow-lg">
            <p className="text-lg font-semibold text-ink">
              Transfer {transferIds.length} student{transferIds.length === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-sm text-muted">
              Choose the class or section to move {transferIds.length === 1 ? "this student" : "these students"} to.
            </p>

            {transferClassesLoading ? (
              <p className="mt-4 text-sm text-muted">Loading classes...</p>
            ) : transferClasses.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                No other classes to transfer into. Create another class first.
              </p>
            ) : (
              <Select
                value={transferTarget}
                onChange={(e) => setTransferTarget(e.target.value)}
                autoFocus
                className="mt-4 w-full"
              >
                <option value="" disabled>
                  Select a class or section...
                </option>
                {transferClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}

            {transferError && (
              <p className="mt-2 text-sm text-danger">{transferError}</p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <Button variant="secondary" onClick={closeTransfer}>
                Cancel
              </Button>
              <Button onClick={confirmTransfer} disabled={!transferTarget || transferSaving}>
                {transferSaving ? "Transferring..." : "Transfer"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type ImportItem = { label: string; hint: string; onSelect: () => void; disabled?: boolean };

// The one "Import" button: a small menu of what to import.
function ImportMenu({ items, busyLabel }: { items: ImportItem[]; busyLabel: string | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative w-full sm:w-auto">
      <Button
        disabled={!!busyLabel}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="w-full whitespace-nowrap sm:w-auto"
      >
        <UploadIcon />
        {busyLabel ?? "Import"}
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`ml-1 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 z-20 mt-1.5 w-72 overflow-hidden rounded-[14px] border border-line/70 bg-card shadow-card py-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="block w-full px-3.5 py-2 text-left transition hover:bg-slate-light disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="block text-sm font-medium text-ink">{item.label}</span>
              <span className="block text-xs text-muted">{item.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
