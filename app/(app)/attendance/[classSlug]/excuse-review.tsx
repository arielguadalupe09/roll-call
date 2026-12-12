"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Button from "@/app/_components/button";
import CollapsibleSection from "@/app/_components/collapsible-section";
import { formatDateLabel } from "@/lib/date";

export type ExcuseRow = {
  id: string;
  student_id: string;
  studentName: string;
  date: string;
  reason: string;
  file_name: string | null;
  fileUrl: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

// Excuse letters students sent from /student (absence_excuses, migration
// 0049). Approving marks that day Excused (E counts toward the grade and
// not toward FA); declining leaves it Absent, and the student can send a
// new one.
export default function ExcuseReview({ classId, excuses }: { classId: string; excuses: ExcuseRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = excuses.filter((e) => e.status === "pending");
  const reviewed = excuses.filter((e) => e.status !== "pending").slice(0, 20);

  async function review(excuse: ExcuseRow, approve: boolean) {
    setBusy(excuse.id);
    setError(null);
    const supabase = createClient();
    if (approve) {
      const { error: attendanceError } = await supabase
        .from("attendance")
        .upsert(
          { class_id: classId, student_id: excuse.student_id, date: excuse.date, method: "manual", status: "excused" },
          { onConflict: "class_id,student_id,date" },
        );
      if (attendanceError) {
        setBusy(null);
        setError(attendanceError.message);
        return;
      }
    }
    const { error: updateError } = await supabase
      .from("absence_excuses")
      .update({ status: approve ? "approved" : "rejected", reviewed_at: new Date().toISOString() })
      .eq("id", excuse.id);
    setBusy(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-6">
      <CollapsibleSection
        title="Excuse letters"
        subtitle={pending.length ? `${pending.length} waiting for you` : excuses.length ? "None waiting" : "None yet"}
        defaultOpen={pending.length > 0}
      >
        {error && <p className="mb-2 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        {excuses.length === 0 ? (
          <p className="text-sm text-muted">
            Students can send an excuse for an absent day from the student portal (Attendance history → Send excuse),
            with a letter or medical certificate. They show up here for you to approve, which marks the day Excused.
          </p>
        ) : (
          pending.length === 0 && <p className="text-sm text-muted">No excuses waiting for review.</p>
        )}
        <ul className="flex flex-col divide-y divide-line">
          {pending.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {e.studentName} <span className="font-normal text-muted">· {formatDateLabel(e.date)}</span>
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink/80">{e.reason}</p>
                {e.fileUrl && (
                  <a
                    href={e.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs font-medium text-navy underline underline-offset-2"
                  >
                    {e.file_name ?? "Attachment"}
                  </a>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => review(e, true)} disabled={busy === e.id}>
                  Approve
                </Button>
                <Button size="sm" variant="secondary" onClick={() => review(e, false)} disabled={busy === e.id}>
                  Decline
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {reviewed.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-xs font-medium text-muted">Recently Reviewed</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {reviewed.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 text-ink/80">
                  <span className="truncate">
                    {e.studentName} · {formatDateLabel(e.date)}
                  </span>
                  <span className={e.status === "approved" ? "text-success-text" : "text-danger"}>
                    {e.status === "approved" ? "Approved" : "Declined"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </CollapsibleSection>
    </div>
  );
}
