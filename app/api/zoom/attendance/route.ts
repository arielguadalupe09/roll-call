import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { instanceParticipants, pastInstances, schoolDate, zoomConfigured, zoomFor, ZoomError } from "@/lib/zoom";
import { matchZoomAttendance } from "@/lib/zoom-attendance";
import type { Student } from "@/lib/types";

// Who joined the class's Zoom meeting on a date, matched to the class list
// (lib/zoom-attendance.ts). Returns a proposal only: the teacher reviews it
// in Attendance and saves. Every Zoom session of the class held that day
// (school time) counts, timed from the first one's start.
export async function POST(request: NextRequest) {
  if (!zoomConfigured()) return NextResponse.json({ error: "Zoom isn't set up for GAINS yet." }, { status: 503 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const classId = typeof body?.classId === "string" ? body.classId : null;
  const date = typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
  const grace = Number.isFinite(Number(body?.graceMinutes)) ? Math.max(0, Math.min(120, Number(body.graceMinutes))) : 15;
  if (!classId || !date) return NextResponse.json({ error: "Missing class or date." }, { status: 400 });

  const [{ data: cls }, { data: students }] = await Promise.all([
    supabase.from("classes").select("id, zoom_meeting_id").eq("id", classId).maybeSingle(),
    supabase.from("students").select("id, name, email, student_number").eq("class_id", classId).order("name"),
  ]);
  const meetingId = (cls as { zoom_meeting_id: string | null } | null)?.zoom_meeting_id;
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!meetingId) return NextResponse.json({ error: "This class has no Zoom meeting created from GAINS." }, { status: 400 });

  const auth = await zoomFor(user.id, user.email);
  if (!auth) return NextResponse.json({ error: "Connect your Zoom account first." }, { status: 409 });
  try {
    const sessions = (await pastInstances(auth, meetingId))
      .filter((i) => schoolDate(i.startTime) === date)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    if (!sessions.length) {
      return NextResponse.json(
        { error: "No Zoom session of this class on that date (reports appear a few minutes after the meeting ends)." },
        { status: 404 },
      );
    }
    const participants = (await Promise.all(sessions.map((s) => instanceParticipants(auth, s.uuid)))).flat();
    const result = matchZoomAttendance(
      ((students as Pick<Student, "id" | "name" | "email" | "student_number">[] | null) ?? []),
      participants,
      sessions[0].startTime,
      grace,
    );
    return NextResponse.json({ meetingStart: sessions[0].startTime, sessions: sessions.length, ...result });
  } catch (err) {
    const e = err instanceof ZoomError ? err : new ZoomError("Couldn't reach Zoom. Try again.");
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
}
