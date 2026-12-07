import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClassMeeting, zoomConfigured, zoomFor, ZoomError } from "@/lib/zoom";
import type { ClassRow } from "@/lib/types";

// Creates the class's Zoom meeting, hosted by the signed-in teacher's own
// Zoom user (their Connect Zoom link, else the account app by email), and saves
// its link on the class. The class is read and written through the
// teacher's own session, so RLS limits this to their classes.
export async function POST(request: NextRequest) {
  if (!zoomConfigured()) return NextResponse.json({ error: "Zoom isn't set up for GAINS yet." }, { status: 503 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const classId = typeof body?.classId === "string" ? body.classId : null;
  if (!classId) return NextResponse.json({ error: "Missing class." }, { status: 400 });

  const { data: cls } = await supabase.from("classes").select("id, name, subject").eq("id", classId).maybeSingle();
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  const c = cls as Pick<ClassRow, "id" | "name" | "subject">;

  const auth = await zoomFor(user.id, user.email);
  if (!auth) return NextResponse.json({ error: "Connect your Zoom account first." }, { status: 409 });
  try {
    const meeting = await createClassMeeting(auth, [c.name, c.subject].filter(Boolean).join(" · "));
    const { error } = await supabase
      .from("classes")
      .update({ zoom_join_url: meeting.joinUrl, zoom_meeting_id: meeting.id })
      .eq("id", classId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ joinUrl: meeting.joinUrl, meetingId: meeting.id });
  } catch (err) {
    const e = err instanceof ZoomError ? err : new ZoomError("Couldn't reach Zoom. Try again.");
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
}
