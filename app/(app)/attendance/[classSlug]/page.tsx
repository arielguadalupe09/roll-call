import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Attendance, Student } from "@/lib/types";
import ManualAttendanceClient from "./manual-attendance-client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export default async function ManualAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ classSlug: string }>;
  // ?date=YYYY-MM-DD opens that date (the class page's chart links here).
  searchParams: Promise<{ date?: string }>;
}) {
  const { classSlug } = await params;
  const { date } = await searchParams;
  const initialDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const supabase = await createClient();

  const { data: classRow } = await supabase
    .from("classes")
    .select("*")
    .eq("slug", classSlug)
    .single();

  if (!classRow) notFound();
  const classId = classRow.id;

  const [{ data: students }, { data: attendance }] = await Promise.all([
    supabase
      .from("students")
      .select("*")
      .eq("class_id", classId)
      .order("name", { ascending: true }),
    fetchAllRows((f, t) => supabase.from("attendance").select("*").eq("class_id", classId).order("id").range(f, t)),
  ]);

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl font-semibold text-ink">
          {classRow.name} — attendance
        </h1>
        <p className="mt-1 text-ink/70">
          Mark attendance manually for a date — useful when a student&apos;s QR
          code won&apos;t scan. Tapping a status saves it immediately.
        </p>

        <ManualAttendanceClient
          classId={classId}
          students={(students as Student[] | null) ?? []}
          initialAttendance={(attendance as Attendance[] | null) ?? []}
          initialDate={initialDate}
        />
      </div>
    </div>
  );
}
