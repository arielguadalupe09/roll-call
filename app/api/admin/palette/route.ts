import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CUSTOM_PALETTE_ID, isHexColor, PALETTE_PRESETS } from "@/lib/palettes";
import { SCHOOL_PALETTE_TAG } from "@/lib/school-palette";

// Saves the school's color palette (Admin -> Appearance). Admins only; the
// row is written with the service role (school_settings has no RLS
// policies), then the cached palette is expired so the next page shows it.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { data: caller } = await supabase.from("teachers").select("is_admin").eq("id", user.id).single();
  if (!caller?.is_admin) return NextResponse.json({ error: "Not authorized." }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const palette = typeof body.palette === "string" ? body.palette : "";
  const custom = palette === CUSTOM_PALETTE_ID;
  if (!custom && !PALETTE_PRESETS.some((p) => p.id === palette))
    return NextResponse.json({ error: "Unknown palette." }, { status: 400 });
  if (custom && !(isHexColor(body.primaryColor) && isHexColor(body.accentColor)))
    return NextResponse.json({ error: "Pick both colors as #rrggbb." }, { status: 400 });

  const { error } = await createAdminClient()
    .from("school_settings")
    .upsert({
      id: true,
      palette,
      // Kept when switching to a preset, so the school's colors are still
      // filled in if the admin goes back to Custom.
      ...(custom ? { primary_color: body.primaryColor.toLowerCase(), accent_color: body.accentColor.toLowerCase() } : {}),
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    });
  if (error) {
    const missing = /school_settings/.test(error.message) && /does not exist|schema cache/.test(error.message);
    return NextResponse.json(
      { error: missing ? "Run migration 0053_school_palette.sql in the Supabase SQL Editor first." : error.message },
      { status: 500 },
    );
  }

  revalidateTag(SCHOOL_PALETTE_TAG, { expire: 0 });
  return NextResponse.json({ ok: true });
}
