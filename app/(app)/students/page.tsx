import { createClient } from "@/lib/supabase/server";
import type { Attendance, ClassRow, Student } from "@/lib/types";
import { computeStudentTiers, type StudentActivityTier } from "@/lib/dashboard-insights";
import AllStudentsClient from "./all-students-client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export default async function AllStudentsPage() {
  const supabase = await createClient();

  const { data: classes } = await supabase
    .from("classes")
    .select("*")
    .order("name", { ascending: true });

  const classList = (classes as ClassRow[] | null) ?? [];
  const classIds = classList.map((c) => c.id);

  const [{ data: students }, { data: attendance }] = classIds.length
    ? await Promise.all([
        fetchAllRows((f, t) => supabase.from("students").select("*").in("class_id", classIds).order("id").range(f, t)),
        fetchAllRows((f, t) => supabase.from("attendance").select("*").in("class_id", classIds).order("id").range(f, t)),
      ])
    : [{ data: [] as Student[] }, { data: [] as Attendance[] }];

  const classById = new Map(classList.map((c) => [c.id, c]));
  const studentsByClass = new Map<string, Student[]>();
  const attendanceByClass = new Map<string, Attendance[]>();
  for (const s of (students as Student[] | null) ?? []) {
    const list = studentsByClass.get(s.class_id) ?? [];
    list.push(s);
    studentsByClass.set(s.class_id, list);
  }
  for (const a of (attendance as Attendance[] | null) ?? []) {
    const list = attendanceByClass.get(a.class_id) ?? [];
    list.push(a);
    attendanceByClass.set(a.class_id, list);
  }

  const tierById = new Map<string, StudentActivityTier | null>();
  for (const [classId, classStudents] of studentsByClass) {
    const tiers = computeStudentTiers(classStudents, attendanceByClass.get(classId) ?? []);
    for (const [studentId, tier] of tiers) tierById.set(studentId, tier);
  }

  const rows = ((students as Student[] | null) ?? [])
    .map((s) => ({
      student: s,
      classId: s.class_id,
      classSlug: classById.get(s.class_id)?.slug ?? s.class_id,
      className: classById.get(s.class_id)?.name ?? "Unknown class",
      tier: tierById.get(s.id) ?? null,
    }))
    .sort((a, b) => a.student.name.localeCompare(b.student.name));

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl font-semibold text-ink">
          All students
        </h1>
        <p className="mt-1 text-ink/70">
          Every student across all of your classes. To edit or remove a
          student, open their class&apos;s Students tab.
        </p>

        <AllStudentsClient rows={rows} />
      </div>
    </div>
  );
}
