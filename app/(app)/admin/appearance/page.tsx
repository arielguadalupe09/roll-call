import { redirect } from "next/navigation";
import { getUser, getTeacherRow } from "@/lib/supabase/server";
import { getSchoolPalette } from "@/lib/school-palette";
import AppearanceClient from "./appearance-client";

// Admin -> Appearance: the school's color palette (lib/palettes.ts).
export default async function AdminAppearancePage() {
  const {
    data: { user },
  } = await getUser();
  if (!user) redirect("/dashboard");
  const caller = await getTeacherRow(user.id);
  if (!caller?.is_admin) redirect("/dashboard");

  const saved = await getSchoolPalette();

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-3xl font-semibold text-ink">Appearance</h1>
        <p className="mt-1 text-muted">
          Choose the colors GAINS uses for your school. It applies to every teacher, the student portal and
          printed cards.
        </p>
        <AppearanceClient saved={saved} />
      </div>
    </div>
  );
}
