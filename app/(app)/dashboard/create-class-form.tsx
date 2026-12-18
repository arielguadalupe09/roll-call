"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Input, Select } from "@/app/_components/input";
import type { ClassRow, GradingConfig } from "@/lib/types";
import { currentAcademicYear } from "@/lib/academic-year";

// What a new class takes from an earlier one ("Copy setup from"): the
// subject and class record details that stay the same from one semester
// to the next, and the whole grading Setup -- but not the students, the
// school year/semester/schedule, or the term cutoff dates.
const COPIED_CLASS_FIELDS = [
  "subject",
  "program_type",
  "course_code",
  "total_units",
  "course_type",
  "year_level",
  "campus",
  "college",
  "department",
  "program",
] as const satisfies readonly (keyof ClassRow)[];
const SKIPPED_CONFIG_FIELDS = new Set(["class_id", "updated_at", "midterm_end_date", "prelim_end_date"]);

export default function CreateClassForm({
  teacherId,
  defaultUsePrelims = false,
  copyFrom = [],
  onCreated,
  autoFocus = false,
}: {
  teacherId: string;
  defaultUsePrelims?: boolean;
  // The teacher's classes, newest first, for "Copy setup from".
  copyFrom?: Pick<ClassRow, "id" | "name" | "subject">[];
  // Called once the class is saved (e.g. to close the popover it sits in).
  onCreated?: () => void;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const { showToast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const source = sourceId
      ? await Promise.all([
          supabase.from("classes").select("*").eq("id", sourceId).single(),
          supabase.from("grading_configs").select("*").eq("class_id", sourceId).maybeSingle(),
        ])
      : null;
    const sourceClass = (source?.[0].data as ClassRow | null) ?? null;
    const sourceConfig = (source?.[1].data as GradingConfig | null) ?? null;
    const copiedFields = sourceClass
      ? Object.fromEntries(COPIED_CLASS_FIELDS.map((k) => [k, sourceClass[k]]))
      : {};

    const { data: newClass, error: insertError } = await supabase
      .from("classes")
      // A new class starts in the current academic year (the teacher's
      // date, not the server's); changeable on the class page.
      .insert({
        name: name.trim(),
        teacher_id: teacherId,
        ...copiedFields,
        academic_year: currentAcademicYear(new Date()),
      })
      .select()
      .single();

    if (insertError) {
      setLoading(false);
      setError(insertError.message);
      return;
    }

    // The DB trigger that auto-creates this class's grading_configs row has
    // already run by the time insert() resolves, so this is a plain update,
    // not a race against that trigger.
    if (sourceConfig && newClass) {
      const copied = Object.fromEntries(
        Object.entries(sourceConfig).filter(([k]) => !SKIPPED_CONFIG_FIELDS.has(k)),
      );
      const { error: configError } = await supabase.from("grading_configs").update(copied).eq("class_id", newClass.id);
      if (configError) showToast("Class added, but its Setup couldn't be copied. Set it up on the Gradebook page.");
    } else if (defaultUsePrelims && newClass) {
      await supabase
        .from("grading_configs")
        .update({ use_prelims: true })
        .eq("class_id", newClass.id);
    }

    setLoading(false);
    showToast(`"${name.trim()}" added${sourceClass ? `, with the setup of ${sourceClass.name}` : ""}`);
    setName("");
    setSourceId("");
    onCreated?.();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap gap-3">
      <Input
        type="text"
        placeholder="Class name, e.g. BS Info Tech 1A"
        aria-label="New class name"
        autoFocus={autoFocus}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="min-w-0 flex-1 border-transparent! bg-paper!"
      />
      <Button type="submit" disabled={loading} className="whitespace-nowrap">
        {loading ? "Adding..." : "Add class"}
      </Button>
      {/* Only once a name is typed, so the box stays one line at rest. */}
      {name.trim() && copyFrom.length > 0 && (
        <label className="flex w-full items-center gap-2 text-xs text-muted">
          <span className="shrink-0">Copy setup from</span>
          <Select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            aria-label="Copy setup from an earlier class"
            className="min-w-0 flex-1 !py-1 text-xs"
          >
            <option value="">None, start fresh</option>
            {copyFrom.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.subject ? ` · ${c.subject}` : ""}
              </option>
            ))}
          </Select>
        </label>
      )}
      {error && <p className="self-center text-sm text-danger">{error}</p>}
    </form>
  );
}
