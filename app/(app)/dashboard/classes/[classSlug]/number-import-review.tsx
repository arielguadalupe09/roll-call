"use client";

import { useMemo, useState } from "react";
import type { Student } from "@/lib/types";
import type { MatchConfidence, NumberImportRow } from "@/lib/student-number-import";
import Button from "@/app/_components/button";
import { Select } from "@/app/_components/input";

export type NumberAssignment = { studentId: string; studentNumber: string };

const BADGE: Record<MatchConfidence | "changed", { label: string; className: string }> = {
  exact: { label: "Match", className: "bg-success/15 text-success-text" },
  likely: { label: "Check", className: "bg-gold/20 text-ink" },
  none: { label: "No match", className: "bg-danger/15 text-danger" },
  changed: { label: "Set by you", className: "bg-slate-light text-ink" },
};

// Every row of an imported student-number file next to the student it was
// matched to, so the teacher sees (and can fix) each pairing before any
// number is saved. "Check" rows are close but not word-for-word matches.
export default function NumberImportReview({
  rows,
  students,
  saving,
  clashes,
  onCancel,
  onSave,
}: {
  rows: NumberImportRow[];
  students: Student[];
  saving: boolean;
  // "number|studentId" pairs another class already has under a different name.
  clashes: Set<string>;
  onCancel: () => void;
  onSave: (assignments: NumberAssignment[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>(() => rows.map((r) => r.studentId ?? ""));
  const sortedStudents = useMemo(() => [...students].sort((a, b) => a.name.localeCompare(b.name)), [students]);
  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  // A student picked on two rows can't take both numbers.
  const pickCount = new Map<string, number>();
  picked.forEach((id) => id && pickCount.set(id, (pickCount.get(id) ?? 0) + 1));
  const pickedIds = new Set(picked.filter(Boolean));
  // A number another student keeps (not re-assigned in this import).
  const keptNumbers = new Map(
    students.filter((s) => s.student_number && !pickedIds.has(s.id)).map((s) => [s.student_number!, s.name]),
  );

  const problems = rows.map((r, i) => {
    const id = picked[i];
    if (!id) return null;
    if ((pickCount.get(id) ?? 0) > 1) return "Picked on more than one row";
    if (clashes.has(`${r.studentNumber}|${id}`)) return "Another class has this number under a different student's name -- not saved";
    const holder = keptNumbers.get(r.studentNumber);
    if (holder) return `Already ${holder}'s number`;
    return null;
  });
  const toSave = rows
    .map((r, i) => ({ studentId: picked[i], studentNumber: r.studentNumber, problem: problems[i] }))
    .filter((a) => a.studentId && !a.problem && studentById.get(a.studentId)?.student_number !== a.studentNumber);
  const blocked = problems.some((p) => p === "Picked on more than one row");

  const counts = { exact: 0, likely: 0, none: 0 };
  rows.forEach((r, i) => {
    if (!picked[i]) counts.none++;
    else if (picked[i] === r.studentId) counts[r.confidence === "exact" ? "exact" : "likely"]++;
    else counts.exact++;
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col rounded-[14px] border border-line/70 bg-card shadow-card shadow-lg">
        <div className="border-b border-line p-5">
          <p className="text-lg font-semibold text-ink">Check the Student Numbers</p>
          <p className="mt-1 text-sm text-muted">
            {rows.length} numbers in the file: {counts.exact} matched, {counts.likely} to check, {counts.none} not matched.
            Look over the rows marked <span className="font-medium">Check</span> and pick the student for any row that
            needs one. Nothing is saved until you press Save.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-[1] border-b border-line bg-slate-light text-xs font-semibold text-navy">
              <tr>
                <th className="py-2 pl-4">Student no.</th>
                <th className="py-2">In the file</th>
                <th className="py-2">Student in this class</th>
                <th className="py-2 pr-4" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const id = picked[i];
                const status: MatchConfidence | "changed" =
                  !id ? "none" : id === r.studentId ? r.confidence : "changed";
                const current = id ? studentById.get(id)?.student_number : null;
                const note =
                  problems[i] ??
                  (current && current !== r.studentNumber
                    ? `Replaces ${current}`
                    : current === r.studentNumber
                      ? "Already saved"
                      : status === "changed"
                        ? null
                        : r.note);
                return (
                  <tr key={i} className="border-b border-line last:border-b-0 align-top">
                    <td className="py-2 pl-4 pr-3 font-mono text-slate">{r.studentNumber}</td>
                    <td className="max-w-[16rem] py-2 pr-3 text-ink/80">
                      <span className="line-clamp-2" title={r.line}>
                        {r.line.replace(new RegExp(r.studentNumber.split("").join("[\\s.-]?"), "i"), "").trim() || r.line}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3">
                      <Select
                        value={id}
                        onChange={(e) => setPicked((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
                        aria-label={`Student for ${r.studentNumber}`}
                        className="w-full !py-1 text-sm"
                      >
                        <option value="">— Skip this row —</option>
                        {sortedStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                      {note && (
                        <span className={`mt-0.5 block text-xs ${problems[i] ? "text-danger" : "text-muted"}`}>{note}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[status].className}`}>
                        {BADGE[status].label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line p-4">
          {blocked ? (
            <span className="mr-auto text-sm text-danger">A student is picked on more than one row.</span>
          ) : (
            clashes.size > 0 && (
              <span className="mr-auto text-sm text-danger">
                Rows marked in red clash with another class and are left out. Check those numbers.
              </span>
            )
          )}
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={() => onSave(toSave.map(({ studentId, studentNumber }) => ({ studentId, studentNumber })))}
            disabled={saving || blocked || toSave.length === 0}
          >
            {saving ? "Saving..." : `Save ${toSave.length} number${toSave.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
