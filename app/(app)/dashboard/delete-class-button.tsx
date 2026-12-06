"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";

// Permanently deletes a class. Everything under it (students, attendance,
// scores, exams, sessions, grade releases...) goes with it through the
// database's on-delete-cascade, so the dialog asks for the class name to be
// typed first, and suggests Archive for classes that are only finished.
export default function DeleteClassButton({
  classId,
  name,
  studentCount,
  redirectTo,
  className = "shrink-0 whitespace-nowrap",
}: {
  classId: string;
  name: string;
  // Shown in the warning when known.
  studentCount?: number;
  // Where to go afterwards (the class page itself no longer exists).
  redirectTo?: string;
  className?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim() === name.trim();

  function close() {
    setOpen(false);
    setTyped("");
    setError(null);
  }

  async function remove() {
    if (!matches) return;
    setDeleting(true);
    setError(null);
    const { error: deleteError } = await createClient().from("classes").delete().eq("id", classId);
    setDeleting(false);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    close();
    showToast(`"${name}" deleted.`);
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)} className={className}>
        Delete
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-class-title"
          onClick={close}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              remove();
            }}
            className="w-full max-w-md rounded-[10px] bg-card p-5 text-left shadow-xl"
          >
            <p id="delete-class-title" className="font-display text-lg font-semibold text-ink">
              Delete “{name}” permanently?
            </p>
            <p className="mt-2 text-sm text-ink/80">
              This removes the class and everything in it
              {studentCount != null ? `: ${studentCount} student${studentCount === 1 ? "" : "s"}, ` : ": students, "}
              attendance, scores, exams and grades. It can&apos;t be undone.
            </p>
            <p className="mt-2 text-sm text-ink/70">
              Just done with the semester? <span className="font-medium">Archive</span> it instead; you can bring it
              back anytime.
            </p>
            <label className="mt-4 flex flex-col gap-1 text-sm text-ink">
              <span>
                Type <span className="font-semibold">{name}</span> to confirm
              </span>
              <Input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                aria-label="Class name"
                autoComplete="off"
              />
            </label>
            {error && <p className="mt-2 text-sm text-danger">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={!matches || deleting}>
                {deleting ? "Deleting..." : "Delete class"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
