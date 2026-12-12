"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// "⋯" menu for rarely used, heavy class actions (Archive, Delete), so a
// red Delete button doesn't sit right beside the class name. The panel is
// hidden with CSS rather than unmounted, so anything an item opened (the
// delete dialog, which is portaled to <body>) survives the menu closing.
export default function ClassActionsMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More class actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-navy hover:bg-paper"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      <div
        role="menu"
        onClick={() => setOpen(false)}
        className={`absolute right-0 top-full z-20 mt-1 min-w-[11rem] overflow-hidden rounded-xl border border-line/60 bg-card py-1 shadow-lg ${
          open ? "" : "hidden"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
