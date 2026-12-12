import { createClient, getUser, getTeacherRow } from "@/lib/supabase/server";
import type { ClassRow } from "@/lib/types";
import Sidebar from "@/app/_components/sidebar";
import TopBar from "@/app/_components/top-bar";
import ClassSubNav from "@/app/_components/class-sub-nav";
import JarvisAssistant from "@/app/_components/jarvis-assistant";
import MobileBottomNav from "@/app/_components/mobile-bottom-nav";
import { DesktopNotifier } from "@/app/_components/desktop-notifications";
import { ActiveClassesProvider } from "@/app/_components/active-classes-context";
import { GradebookTabProvider } from "@/app/_components/gradebook-tab-context";

export default async function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  // getUser() checks the session locally (no network), so the two queries
  // this layout needs -- classes and the teacher row -- run together in one
  // round trip.
  const {
    data: { user },
  } = await getUser();
  const [{ data: classes }, teacher] = await Promise.all([
    supabase.from("classes").select("*").eq("archived", false).order("name", { ascending: true }),
    user ? getTeacherRow(user.id) : Promise.resolve(null),
  ]);
  const classRows = (classes as ClassRow[] | null) ?? [];

  const isAdmin = teacher?.is_admin ?? false;

  return (
    <ActiveClassesProvider>
      <GradebookTabProvider>
        <div id="app-shell" className="flex h-full min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <Sidebar classes={classRows} email={user?.email ?? ""} isAdmin={isAdmin} />
          {/* Bottom padding: phones clear the bottom nav plus the floating
              assistant button above it, so the end of a page can scroll
              out from under both. */}
          <main id="app-main" className="ledger-page min-h-0 min-w-0 flex-1 overflow-y-auto pb-40 md:pb-28">
            {/* z-[35]: above page content that is itself positioned/sticky
                (e.g. the gradebook Overview's pinned Student column), which
                would otherwise paint over this bar while scrolling, and above
                the phone class-menu row so its dropdowns cover it. */}
            <div className="sticky top-0 z-[35] bg-card">
              <TopBar
                classes={classRows}
                email={user?.email ?? ""}
                fullName={teacher?.full_name ?? null}
                nav={<ClassSubNav defaultClassSlug={classRows[0]?.slug ?? null} />}
              />
            </div>
            {/* Phones: the class menu gets its own row, which scrolls away so
                only the navy bar stays on screen (from md it's in the top
                bar itself). */}
            <div className="relative z-20 flex min-h-12 items-center border-b border-line/60 bg-card px-4 py-2 sm:px-8 md:hidden">
              <ClassSubNav defaultClassSlug={classRows[0]?.slug ?? null} />
            </div>
            {children}
          </main>
          <JarvisAssistant classes={classRows} />
          {/* Phones only (md:hidden): Today, Scan, Classes, Messages. */}
          <MobileBottomNav firstClassSlug={classRows[0]?.slug ?? null} />
          <DesktopNotifier classes={classRows.map((c) => ({ id: c.id, slug: c.slug, name: c.name }))} />
        </div>
      </GradebookTabProvider>
    </ActiveClassesProvider>
  );
}
