import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { disconnectZoom } from "@/lib/zoom";

// Forgets the teacher's Zoom connection (and revokes it at Zoom). Class
// links already created keep working; GAINS just can't make new meetings
// or read attendance until they connect again.
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  await disconnectZoom(user.id);
  return NextResponse.json({ ok: true });
}
