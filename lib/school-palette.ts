import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_SCHOOL_PALETTE, type SchoolPalette } from "@/lib/palettes";

// Server-only (service role). The school's saved palette (school_settings, migration 0053), read for
// every page by the root layout -- so it's cached, and the admin's save
// (app/api/admin/palette) expires the cache with revalidateTag.
export const SCHOOL_PALETTE_TAG = "school-palette";

async function readSchoolPalette(): Promise<SchoolPalette> {
  const { data, error } = await createAdminClient()
    .from("school_settings")
    .select("palette, primary_color, accent_color")
    .eq("id", true)
    .maybeSingle();
  // No row yet, or the migration hasn't been run: the GAINS default.
  if (error || !data) return DEFAULT_SCHOOL_PALETTE;
  return { palette: data.palette, primaryColor: data.primary_color, accentColor: data.accent_color };
}

export const getSchoolPalette = unstable_cache(readSchoolPalette, ["school-palette"], {
  tags: [SCHOOL_PALETTE_TAG],
  revalidate: 3600,
});
