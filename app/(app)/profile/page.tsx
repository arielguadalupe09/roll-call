import { redirect } from "next/navigation";
import { createClient, getUser, getTeacherRow } from "@/lib/supabase/server";
import ProfileForm from "./profile-form";
import RecordCardBrandingForm from "./record-card-branding-form";
import ZoomConnection from "./zoom-connection";
import { zoomConnectionEmail, zoomOAuthConfigured } from "@/lib/zoom";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getUser();

  if (!user) redirect("/login");

  const [teacher, zoom] = await Promise.all([getTeacherRow(user.id), zoomConnectionEmail(user.id)]);

  const [logoUrl, logoUrlSecondary] = await Promise.all([
    teacher?.card_logo_path
      ? supabase.storage
          .from("card-logos")
          .createSignedUrl(teacher.card_logo_path, 3600)
          .then(({ data }) => data?.signedUrl ?? null)
      : Promise.resolve(null),
    teacher?.card_logo_path_secondary
      ? supabase.storage
          .from("card-logos")
          .createSignedUrl(teacher.card_logo_path_secondary, 3600)
          .then(({ data }) => data?.signedUrl ?? null)
      : Promise.resolve(null),
  ]);

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-semibold text-ink">
          Profile
        </h1>
        <p className="mt-1 text-muted">{user.email}</p>

        <ProfileForm
          teacherId={user.id}
          initialFullName={teacher?.full_name ?? null}
          initialDefaultUsePrelims={teacher?.default_use_prelims ?? false}
          initialWeeklyDigest={teacher?.weekly_digest ?? true}
        />

        <RecordCardBrandingForm
          teacherId={user.id}
          initialSchoolName={teacher?.card_school_name ?? null}
          initialCampusLine={teacher?.card_campus_line ?? null}
          initialLogoUrl={logoUrl}
          initialLogoUrlSecondary={logoUrlSecondary}
        />

        {/* Only once the university's Zoom app is set up (lib/zoom.ts). */}
        {zoomOAuthConfigured() && <ZoomConnection connected={zoom.connected} email={zoom.email} />}
      </div>
    </div>
  );
}
