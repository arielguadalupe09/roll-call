import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeZoomConnection, ZoomError } from "@/lib/zoom";

// Zoom sends the teacher back here after they approve (or cancel).
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const state = request.nextUrl.searchParams.get("state");
  const code = request.nextUrl.searchParams.get("code");
  const expected = request.cookies.get("zoom_oauth_state")?.value;
  const next = request.cookies.get("zoom_oauth_next")?.value ?? "/profile";

  const back = (status: string) => {
    const url = new URL(next, origin);
    url.searchParams.set("zoom", status);
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: "zoom_oauth_state", path: "/api/zoom" });
    res.cookies.delete({ name: "zoom_oauth_next", path: "/api/zoom" });
    return res;
  };

  if (!code) return back("cancelled");
  if (!state || !expected || state !== expected) return back("failed");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));

  try {
    await completeZoomConnection(user.id, code, origin);
    return back("connected");
  } catch (err) {
    console.error("[zoom] connect failed", err instanceof ZoomError ? err.message : err);
    return back("failed");
  }
}
