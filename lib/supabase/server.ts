import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Teacher } from "@/lib/types";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component - middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

// The signed-in teacher for this request. Uses getClaims(), which verifies
// the session JWT locally against the project's published ES256 signing
// key (fetched once and cached per server instance) instead of asking the
// Auth server on every call the way getUser() does -- that round trip ran
// on every page load, twice with the proxy's. Same return shape as
// getUser() for the two fields pages use (id, email). cache() dedupes it
// within one request (layout + page).
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const user =
    !error && claims?.sub ? { id: claims.sub as string, email: (claims.email as string | undefined) ?? "" } : null;
  return { data: { user }, error };
});

// The layout (is_admin) and several pages (default_use_prelims, full
// profile) each queried the teachers table separately for the same row on
// the same request. Fetching the whole row once and letting every caller
// pick the columns it needs collapses those into a single round trip.
export const getTeacherRow = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("teachers").select("*").eq("id", userId).single();
  return data as Teacher | null;
});
