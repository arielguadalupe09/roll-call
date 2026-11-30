import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeStudentNumber, numberConflicts } from "@/lib/student-lookup";

// Before a teacher saves student numbers (add, edit, class-list or number
// import), checks them against every other class -- including other
// teachers', which RLS hides from the teacher -- so a mistyped number can't
// join a student to a different person's subjects. Answers only which
// numbers clash, never whose they are.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    classId?: unknown;
    entries?: { studentNumber?: unknown; name?: unknown }[];
  } | null;
  const classId = typeof body?.classId === "string" ? body.classId : "";
  const entries = (Array.isArray(body?.entries) ? body.entries : [])
    .map((e) => ({ studentNumber: normalizeStudentNumber(e?.studentNumber), name: String(e?.name ?? "") }))
    .filter((e) => e.studentNumber && e.name)
    .slice(0, 1000);
  if (!classId) return NextResponse.json({ error: "Missing class." }, { status: 400 });

  // The teacher's own client: a class that isn't theirs isn't found.
  const { data: ownClass } = await supabase.from("classes").select("id").eq("id", classId).maybeSingle();
  if (!ownClass) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!entries.length) return NextResponse.json({ conflicts: [] });

  const admin = createAdminClient();
  const numbers = [...new Set(entries.map((e) => e.studentNumber))];
  const others: { student_number: string | null; name: string; created_at: string | null }[] = [];
  for (let i = 0; i < numbers.length; i += 200) {
    const { data, error } = await admin
      .from("students")
      .select("student_number, name, created_at")
      .in("student_number", numbers.slice(i, i + 200))
      .neq("class_id", classId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    others.push(...(data ?? []));
  }
  return NextResponse.json({ conflicts: numberConflicts(entries, others) });
}
