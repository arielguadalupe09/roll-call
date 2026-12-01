import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Attendance, ParticipationLog, Student } from "@/lib/types";
import RecordsClient from "./records-client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export default async function RecordsPage({
  params,
}: {
  params: Promise<{ classSlug: string }>;
}) {
  const { classSlug } = await params;
  const supabase = await createClient();

  const { data: classRow } = await supabase
    .from("classes")
    .select("*")
    .eq("slug", classSlug)
    .single();

  if (!classRow) notFound();
  const classId = classRow.id;

  const [{ data: students }, { data: attendance }, { data: participation }] =
    await Promise.all([
      supabase
        .from("students")
        .select("*")
        .eq("class_id", classId)
        .order("name", { ascending: true }),
      fetchAllRows((f, t) =>
        supabase
          .from("attendance")
          .select("*")
          .eq("class_id", classId)
          .order("date", { ascending: true })
          .order("id")
          .range(f, t),
      ),
      fetchAllRows((f, t) =>
        supabase
          .from("participation_logs")
          .select("*")
          .eq("class_id", classId)
          .order("date", { ascending: true })
          .order("id")
          .range(f, t),
      ),
    ]);

  return (
    <RecordsClient
      classId={classId}
      className={classRow.name}
      students={(students as Student[] | null) ?? []}
      initialAttendance={(attendance as Attendance[] | null) ?? []}
      initialParticipation={(participation as ParticipationLog[] | null) ?? []}
    />
  );
}
