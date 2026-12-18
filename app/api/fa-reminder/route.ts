import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deliver, renderFaReminderEmail } from "@/lib/notify";
import type { ClassRow, Student } from "@/lib/types";

const COOLDOWN_DAYS = 7;

// Sends one student the "close to the absence limit" email (lib/notify.ts)
// and records it in fa_reminders (migration 0052). Read and written
// through the teacher's own session, so RLS limits it to their students.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const studentId = typeof body?.studentId === "string" ? body.studentId : null;
  if (!studentId) return NextResponse.json({ error: "Missing student." }, { status: 400 });

  const { data: student } = await supabase.from("students").select("id, name, email, class_id").eq("id", studentId).maybeSingle();
  const s = student as Pick<Student, "id" | "name" | "email" | "class_id"> | null;
  if (!s) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  if (!s.email) return NextResponse.json({ error: "This student has no email on file." }, { status: 400 });

  const since = new Date(Date.now() - COOLDOWN_DAYS * 86400_000).toISOString();
  const { data: recent } = await supabase
    .from("fa_reminders")
    .select("sent_at")
    .eq("student_id", s.id)
    .gte("sent_at", since)
    .neq("status", "failed")
    .limit(1)
    .maybeSingle();
  if (recent) return NextResponse.json({ error: "Already reminded in the last 7 days." }, { status: 409 });

  const { data: cls } = await supabase.from("classes").select("name, subject").eq("id", s.class_id).maybeSingle();
  const c = cls as Pick<ClassRow, "name" | "subject"> | null;
  const className = c?.subject ? `${c.subject} (${c.name})` : (c?.name ?? "your class");
  const { subject, body: text, html } = renderFaReminderEmail({
    studentName: s.name,
    className,
    portalUrl: process.env.APP_URL || request.nextUrl.origin,
  });
  const result = await deliver(s.email, subject, text, html);
  const { data: row } = await supabase
    .from("fa_reminders")
    .insert({ class_id: s.class_id, student_id: s.id, status: result.status })
    .select("sent_at")
    .single();
  if (result.status === "failed") return NextResponse.json({ error: "The email couldn't be sent. Try again later." }, { status: 502 });
  return NextResponse.json({ status: result.status, sentAt: (row as { sent_at: string } | null)?.sent_at ?? new Date().toISOString() });
}
