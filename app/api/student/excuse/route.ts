import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { findStudent } from "@/lib/student-lookup";
import { bindDeviceIfUnset, checkDeviceLock } from "@/lib/student-device-lock";

// A student's excuse for an absence (absence_excuses, migration 0049): a
// reason and optionally a photo/PDF of a letter or medical certificate.
// The teacher approves it in Attendance, which marks the day Excused.
// Same service-role + device-lock trust model as submit-assignment, and the
// file rides in the request body, so it's capped well under Vercel's ~4.5MB.
const BUCKET = "excuse-letters";
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_REASON = 1000;

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const code = form.get("code");
  const deviceId = form.get("deviceId");
  const classId = form.get("classId");
  const date = form.get("date");
  const reason = form.get("reason");
  const file = form.get("file");

  if (typeof code !== "string" || !code) return NextResponse.json({ error: "Missing code." }, { status: 400 });
  if (typeof classId !== "string" || !classId) return NextResponse.json({ error: "Missing class." }, { status: 400 });
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Missing date." }, { status: 400 });
  }
  const reasonText = typeof reason === "string" ? reason.trim().slice(0, MAX_REASON) : "";
  if (!reasonText) return NextResponse.json({ error: "Please say why you were absent." }, { status: 400 });
  const upload = file instanceof File && file.size > 0 ? file : null;
  if (upload && upload.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "File is too large -- please keep it under 4MB." }, { status: 413 });
  }
  if (upload && !/^(image\/|application\/pdf$)/.test(upload.type)) {
    return NextResponse.json({ error: "Attach a photo or a PDF." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const student = await findStudent(supabase, code, { classId });
  if (!student) return NextResponse.json({ error: "That code doesn't match any student." }, { status: 404 });

  const lock = await checkDeviceLock(supabase, student, typeof deviceId === "string" && deviceId ? deviceId : null);
  if (!lock.ok) return NextResponse.json({ error: lock.error }, { status: 403 });
  await bindDeviceIfUnset(supabase, student, typeof deviceId === "string" ? deviceId : null);

  // Only for a real class date the student missed: a date someone in the
  // class has a record for, where this student isn't present or late.
  const [{ data: classDate }, { data: own }, { data: existing }] = await Promise.all([
    supabase.from("attendance").select("id").eq("class_id", classId).eq("date", date).limit(1).maybeSingle(),
    supabase.from("attendance").select("status").eq("student_id", student.id).eq("date", date).maybeSingle(),
    supabase.from("absence_excuses").select("id, status, file_path").eq("student_id", student.id).eq("date", date).maybeSingle(),
  ]);
  if (!classDate) return NextResponse.json({ error: "There was no class on that date." }, { status: 400 });
  const status = (own as { status: string } | null)?.status;
  if (status === "present" || status === "late" || status === "excused") {
    return NextResponse.json({ error: "You weren't marked absent that day." }, { status: 400 });
  }
  const prior = existing as { id: string; status: string; file_path: string | null } | null;
  if (prior?.status === "approved") {
    return NextResponse.json({ error: "Your excuse for that day is already approved." }, { status: 400 });
  }

  let filePath = prior?.file_path ?? null;
  let fileName: string | null = null;
  if (upload) {
    const safeName = upload.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "excuse";
    filePath = `${classId}/${student.id}/${date}-${safeName}`;
    fileName = upload.name;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, upload, { upsert: true, contentType: upload.type });
    if (uploadError) return NextResponse.json({ error: "Could not upload the file." }, { status: 500 });
  }

  // A resubmission (say, after a rejection) replaces the old one and goes
  // back to pending.
  const { error } = await supabase.from("absence_excuses").upsert(
    {
      class_id: classId,
      student_id: student.id,
      date,
      reason: reasonText,
      ...(upload ? { file_path: filePath, file_name: fileName } : {}),
      status: "pending",
      reviewed_at: null,
      created_at: new Date().toISOString(),
    },
    { onConflict: "student_id,date" },
  );
  if (error) return NextResponse.json({ error: "Could not send your excuse." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
