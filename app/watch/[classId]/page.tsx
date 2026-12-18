import { notFound } from "next/navigation";
import EmptyState from "@/app/_components/empty-state";
import { createAdminClient } from "@/lib/supabase/admin";
import type { VideoLecture } from "@/lib/types";
import Button from "@/app/_components/button";

export default async function WatchPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const supabase = createAdminClient();

  const { data: classRow } = await supabase
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .maybeSingle();

  if (!classRow) notFound();

  const { data: lectures } = await supabase
    .from("video_lectures")
    .select("*")
    .eq("class_id", classId)
    .eq("published", true)
    .order("created_at", { ascending: false });

  const lectureList = (lectures as VideoLecture[] | null) ?? [];

  const withUrls = await Promise.all(
    lectureList.map(async (lecture) => {
      if (!lecture.storage_path) return { ...lecture, signedUrl: null as string | null };
      const { data: signed } = await supabase.storage
        .from("lecture-videos")
        .createSignedUrl(lecture.storage_path, 3600);
      return { ...lecture, signedUrl: signed?.signedUrl ?? null };
    }),
  );

  return (
    <div className="min-h-screen bg-paper px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-ink">{classRow.name}</h1>
        <p className="mt-1 text-muted">Video lectures</p>

        {withUrls.length === 0 && (
          <EmptyState className="mt-8" message="No lectures have been posted for this class yet." />
        )}

        <ul className="mt-6 flex flex-col gap-6">
          {withUrls.map((lecture) => (
            <li key={lecture.id} className="rounded-[14px] border border-line/70 bg-card shadow-card p-4">
              <p className="text-lg font-semibold text-ink">{lecture.title}</p>
              {lecture.description && (
                <p className="mt-1 whitespace-pre-wrap text-ink/80">{lecture.description}</p>
              )}
              {lecture.signedUrl ? (
                <video controls className="mt-3 w-full rounded-lg" src={lecture.signedUrl} />
              ) : lecture.video_url ? (
                <Button
                  href={lecture.video_url}
                  external
                  target="_blank"
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                >
                  Watch on external site
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
