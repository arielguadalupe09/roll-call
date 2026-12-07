import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { zoomAuthorizeUrl, zoomOAuthConfigured } from "@/lib/zoom";

// "Connect Zoom": sends the signed-in teacher to Zoom to approve GAINS. A
// random state in an httpOnly cookie ties the callback to this browser
// (CSRF), and `next` says where to come back to (a local path only).
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  if (!zoomOAuthConfigured()) return NextResponse.redirect(new URL("/profile?zoom=unavailable", origin));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));

  const nextParam = request.nextUrl.searchParams.get("next") ?? "/profile";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/profile";
  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(zoomAuthorizeUrl(origin, state));
  const cookie = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/api/zoom", maxAge: 600 };
  res.cookies.set("zoom_oauth_state", state, cookie);
  res.cookies.set("zoom_oauth_next", next, cookie);
  return res;
}
