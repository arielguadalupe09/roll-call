"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/app/_components/button";
import type { ClassRow } from "@/lib/types";
import CreateClassForm from "./create-class-form";

// "+ New class" in the Dashboard header: adding a class happens a few
// times a semester, so the form waits in a popover instead of taking the
// top of the page. Starts open for a teacher with no classes yet.
export default function NewClassButton({
  teacherId,
  defaultUsePrelims,
  copyFrom,
  defaultOpen = false,
}: {
  teacherId: string;
  defaultUsePrelims: boolean;
  copyFrom: Pick<ClassRow, "id" | "name" | "subject">[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const boxRef = useRef<HTMLDivElement>(null);

  // Close on Escape or a click outside.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <Button onClick={() => setOpen((o) => !o)} className="gap-1.5" variant={open ? "secondary" : "primary"}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        New class
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label="Add a class"
          className="absolute right-0 top-full z-30 mt-2 w-[min(26rem,calc(100vw-2rem))] rounded-[14px] border border-line/70 bg-card p-4 shadow-lg"
        >
          <p className="mb-3 text-xs text-muted">
            Name it Program + Year + Section, e.g. <span className="font-semibold text-ink">BS Info Tech 1A</span> or{" "}
            <span className="font-semibold text-ink">CWTS BSHM 1B</span>. You can set the subject on the class page after,
            or copy a past class&apos;s subject and grading setup for a new semester.
          </p>
          <CreateClassForm
            teacherId={teacherId}
            defaultUsePrelims={defaultUsePrelims}
            copyFrom={copyFrom}
            onCreated={() => setOpen(false)}
            autoFocus
          />
        </div>
      )}
    </div>
  );
}
