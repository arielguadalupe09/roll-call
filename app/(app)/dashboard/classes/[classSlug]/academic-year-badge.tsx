"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  academicYearLabel,
  academicYearOptions,
  currentAcademicYear,
  normalizeAcademicYear,
  SEMESTER_OPTIONS,
} from "@/lib/academic-year";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Select } from "@/app/_components/input";

// "A.Y. 2026-2027 · 1st Sem" under the class name, editable in place. Same
// fields as Class record info (classes.academic_year / semester), so the
// export and printouts pick it up too.
export default function AcademicYearBadge({
  classId,
  initialAcademicYear,
  initialSemester,
}: {
  classId: string;
  initialAcademicYear: string | null;
  initialSemester: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [academicYear, setAcademicYear] = useState(initialAcademicYear);
  const [semester, setSemester] = useState(initialSemester);
  const [editing, setEditing] = useState(false);
  const [ayDraft, setAyDraft] = useState("");
  const [semDraft, setSemDraft] = useState("");
  const [saving, setSaving] = useState(false);

  function startEdit() {
    const now = new Date();
    setAyDraft(normalizeAcademicYear(academicYear) ?? currentAcademicYear(now));
    setSemDraft(semester ?? "");
    setEditing(true);
  }

  async function save() {
    setSaving(true);
    const { error } = await createClient()
      .from("classes")
      .update({ academic_year: ayDraft || null, semester: semDraft || null })
      .eq("id", classId);
    setSaving(false);
    if (error) {
      showToast(error.message);
      return;
    }
    setAcademicYear(ayDraft || null);
    setSemester(semDraft || null);
    setEditing(false);
    router.refresh();
  }

  if (editing) {
    const semesters: string[] = [...SEMESTER_OPTIONS];
    if (semester && !semesters.includes(semester)) semesters.unshift(semester);
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select value={ayDraft} onChange={(e) => setAyDraft(e.target.value)} aria-label="Academic year" className="!w-auto !py-1 text-sm">
          {academicYearOptions(new Date(), academicYear).map((y) => (
            <option key={y} value={y}>
              A.Y. {y}
            </option>
          ))}
        </Select>
        <Select value={semDraft} onChange={(e) => setSemDraft(e.target.value)} aria-label="Semester" className="!w-auto !py-1 text-sm">
          <option value="">No semester</option>
          {semesters.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Button size="sm" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  const label = academicYearLabel(academicYear, semester);
  return (
    <button
      type="button"
      onClick={startEdit}
      title="Change academic year and semester"
      className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium transition ${
        label ? "bg-navy/10 text-navy hover:bg-navy/15" : "border border-dashed border-line text-muted hover:text-ink"
      }`}
    >
      {label ?? "Set academic year"}
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M11 2.5l2.5 2.5L6 12.5H3.5V10L11 2.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
