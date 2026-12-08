import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { schoolDate } from "@/lib/zoom";

// Zoom's event notifications (the Zoom app's Event subscription, endpoint
// <site>/api/zoom/webhook, event "Meeting has ended"). When a class's Zoom
// meeting ends, a zoom_attendance_drafts row (migration 0052) records it
// so the teacher gets "Zoom attendance is ready to review"; nothing is
// written to attendance until they review it.
//
// Every request is verified with the app's Secret Token
// (ZOOM_WEBHOOK_SECRET_TOKEN): an HMAC of the timestamp and body, as Zoom
// signs it, and no older than 5 minutes. Anything else is rejected.

function sign(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function POST(request: NextRequest) {
  const secret = process.env.ZOOM_WEBHOOK_SECRET_TOKEN;
  if (!secret) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  const raw = await request.text();
  const timestamp = request.headers.get("x-zm-request-timestamp") ?? "";
  const signature = request.headers.get("x-zm-signature") ?? "";
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300;
  if (!fresh || !safeEqual(signature, `v0=${sign(secret, `v0:${timestamp}:${raw}`)}`)) {
    return NextResponse.json({ error: "Bad signature." }, { status: 401 });
  }

  let body: { event?: string; payload?: { plainToken?: string; object?: Record<string, unknown> } };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad body." }, { status: 400 });
  }

  // Zoom checks the endpoint when it's saved: echo its token, signed.
  if (body.event === "endpoint.url_validation" && body.payload?.plainToken) {
    const plainToken = body.payload.plainToken;
    return NextResponse.json({ plainToken, encryptedToken: sign(secret, plainToken) });
  }

  if (body.event === "meeting.ended") {
    const o = body.payload?.object ?? {};
    const meetingId = o.id != null ? String(o.id) : null;
    const uuid = typeof o.uuid === "string" ? o.uuid : null;
    const start = typeof o.start_time === "string" ? o.start_time : null;
    const end = typeof o.end_time === "string" ? o.end_time : new Date().toISOString();
    if (meetingId && uuid && start) {
      const admin = createAdminClient();
      const { data: classes } = await admin.from("classes").select("id").eq("zoom_meeting_id", meetingId);
      for (const c of (classes as { id: string }[] | null) ?? []) {
        await admin
          .from("zoom_attendance_drafts")
          .upsert(
            { class_id: c.id, meeting_uuid: uuid, date: schoolDate(start), started_at: start, ended_at: end },
            { onConflict: "meeting_uuid", ignoreDuplicates: true },
          );
      }
    }
  }
  // Every other event (and meetings that aren't a GAINS class) is ignored.
  return NextResponse.json({ ok: true });
}
