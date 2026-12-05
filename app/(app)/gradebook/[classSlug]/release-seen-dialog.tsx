"use client";

import { useEffect, useState } from "react";
import type { Student } from "@/lib/types";

// Who has opened their "your grade is out" notice in the student portal for
// a released term, and who hasn't yet (grade_release_views).
export default function ReleaseSeenDialog({
  title,
  students,
  seen,
  onClose,
}: {
  title: string;
  students: Student[];
  seen: { student_id: string; seen_at: string }[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"seen" | "unseen">(seen.length ? "seen" : "unseen");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const seenAt = new Map(seen.map((v) => [v.student_id, v.seen_at]));
  const byName = (a: Student, b: Student) => a.name.localeCompare(b.name);
  const seenStudents = students
    .filter((s) => seenAt.has(s.id))
    .sort((a, b) => seenAt.get(b.id)!.localeCompare(seenAt.get(a.id)!));
  const unseenStudents = students.filter((s) => !seenAt.has(s.id)).sort(byName);
  const list = tab === "seen" ? seenStudents : unseenStudents;

  const tabClass = (active: boolean) =>
    `flex-1 rounded-sm px-3 py-1.5 text-sm font-medium ${
      active ? "bg-slate text-card" : "text-ink/70 hover:bg-paper hover:text-ink"
    }`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="release-seen-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-[10px] border border-line bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-line p-5">
          <p id="release-seen-title" className="font-display text-lg font-semibold text-ink">
            {title}
          </p>
          <p className="mt-1 text-sm text-ink/70">
            {seenStudents.length} of {students.length} students have opened their grade in the student portal.
          </p>
          <div className="mt-3 flex gap-1 rounded-md border border-line p-1">
            <button type="button" className={tabClass(tab === "seen")} onClick={() => setTab("seen")}>
              Seen ({seenStudents.length})
            </button>
            <button type="button" className={tabClass(tab === "unseen")} onClick={() => setTab("unseen")}>
              Not yet ({unseenStudents.length})
            </button>
          </div>
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 ? (
            <li className="p-5 text-sm text-ink/70">
              {tab === "seen" ? "No one has opened it yet." : "Everyone has seen their grade."}
            </li>
          ) : (
            list.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 text-sm last:border-b-0"
              >
                <span className="min-w-0 truncate text-ink">{s.name}</span>
                <span className="shrink-0 text-xs text-ink/60">
                  {tab === "seen"
                    ? new Date(seenAt.get(s.id)!).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : s.email
                      ? "has email"
                      : "no email"}
                </span>
              </li>
            ))
          )}
        </ul>

        <div className="flex justify-end border-t border-line p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-line px-4 py-1.5 text-sm font-medium text-ink hover:bg-paper"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
